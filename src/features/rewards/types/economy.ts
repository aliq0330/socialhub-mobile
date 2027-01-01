/** Typed answers of the phase-8 economy functions (supabase/migrations/20261218000000_economy_phase8.sql). Read-only views: the server decides. */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type UsageScope = 'game_only' | 'socialhub_global' | 'multi_context';
export type ItemContext = 'game' | 'profile' | 'venue';
export type RuleKind = 'starter' | 'level' | 'wins' | 'achievement' | 'mission' | 'event' | 'coin' | 'collection';
export type LedgerType =
  | 'game_reward' | 'mission_reward' | 'daily_login' | 'achievement_reward' | 'store_purchase' | 'gift' | 'event_reward' | 'season_reward' | 'admin_adjustment';
export type BoardKind = 'xp' | 'wins' | 'coins';
export type BoardPeriod = 'all' | 'week' | 'season';
export type MissionPeriod = 'daily' | 'weekly' | 'once' | 'event';

export interface Wallet {
  balance: number;
  totalEarned: number;
  totalSpent: number;
}

/** Level numbers of one XP total under one level curve (the server sends them; the engine can recompute them). */
export interface LevelInfo {
  level: number;
  xp: number;
  levelXp: number;
  nextLevelXp: number | null;
}

export interface CareerSummary extends LevelInfo {
  gameId: string;
  games: number;
  wins: number;
}

export interface EconomyMe {
  wallet: Wallet;
  global: LevelInfo & { streakDays: number; bestStreak: number };
  careers: CareerSummary[];
  /** Games that pay rewards (an active, eligible config). */
  games: string[];
  /** Worn global items by slot (title, badge, frame). */
  worn: Record<string, string>;
  loginClaimable: boolean;
  missionsReady: number;
  giftsUnseen: number;
  showcase: string[];
}

export interface RecentGameReward {
  xp: number;
  coins: number;
  place: number | null;
  players: number;
  won: boolean;
  capped: boolean;
  createdAt: string;
}

export interface GameCareer {
  gameId: string;
  rewarded: boolean;
  progress: LevelInfo & {
    games: number;
    wins: number;
    losses: number;
    podiums: number;
    winRate: number;
    bestScore: number | null;
    winStreak: number;
    bestWinStreak: number;
    lastPlayedAt: string | null;
  };
  today: { games: number; xp: number; coins: number; cap: number | null; xpCap: number | null; coinCap: number | null };
  week: { xp: number; wins: number; games: number };
  rank: number | null;
  configVersion: number | null;
  items: { owned: number; total: number };
  recent: RecentGameReward[];
}

export interface UnlockRule {
  kind: RuleKind;
  level: number | null;
  wins: number | null;
  ref: string | null;
  price: number;
  minLevel: number;
  current: number;
  goal: number;
  met: boolean;
}

export interface EconomyItem {
  id: string;
  gameId: string;
  category: string;
  slot: string;
  globalSlot: string | null;
  rarity: Rarity;
  usageScope: UsageScope;
  contexts: ItemContext[];
  meta: Record<string, unknown>;
  sort: number;
  owned: boolean;
  source: string | null;
  equipped: boolean;
  rules: UnlockRule[];
  listed: boolean;
  featured: boolean;
}

/** One thing of mine, whatever game it is from (`my_bag`, docs/GAME-STORE.md "The bag"). */
export interface BagItem {
  id: string;
  gameId: string;
  slot: string;
  globalSlot: string | null;
  rarity: Rarity;
  /** When it became mine, ISO. */
  acquiredAt: string;
  /** Worn in its own game. */
  worn: boolean;
  /** Shown on my profile (frame, title, badge). */
  onProfile: boolean;
}

export interface Bag {
  items: BagItem[];
  /** How many things a game has in all, without what everybody starts with and collections. */
  totals: Record<string, number>;
}

export interface ScopeItems {
  scope: string;
  level: number;
  coins: number;
  equipped: Record<string, string>;
  items: EconomyItem[];
}

export interface Mission {
  id: string;
  gameId: string;
  kind: string;
  period: MissionPeriod;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardXp: number;
  rewardCoins: number;
  rewardItem: string | null;
  resetsAt: string | null;
}

/** Games in which finished missions wait to be taken. */
export type MissionsWaiting = ReadonlyArray<{ gameId: string; count: number }>;

export interface MissionBoard {
  missions: Mission[];
  /** Rewards of daily missions I took today, of all games together, and how many there are in a day. Null from a server without the limit. */
  daily: { claimed: number; cap: number } | null;
}

export interface AchievementEntry {
  id: string;
  gameId: string;
  metric: string;
  goal: number;
  progress: number;
  rarity: Rarity;
  icon: string;
  unlockedAt: string | null;
  rewardXp: number;
  rewardCoins: number;
  rewardItem: string | null;
}

export interface LoginDay {
  dayIndex: number;
  coins: number;
  xp: number;
  item: string | null;
}

export interface DailyLogin {
  today: string;
  claimable: boolean;
  streak: number;
  bestStreak: number;
  totalDays: number;
  nextDayIndex: number;
  graceDays: number;
  cycle: LoginDay[];
  calendar: { day: string; streak: number; dayIndex: number; coins: number; xp: number }[];
}

export interface LoginClaim {
  streak: number;
  dayIndex: number;
  coins: number;
  xp: number;
  item: string | null;
  achievements: string[];
  items: string[];
  balance: number;
}

export interface ClaimResult {
  xp: number;
  coins: number;
  item: string | null;
  achievements: string[];
  items: string[];
  balance: number;
}

export interface PurchaseResult {
  item: string;
  price: number;
  coins: number;
  replayed: boolean;
}

/** What a store offers today: one item for less until midnight (platform time), and the missing pieces of its set in one purchase. */
export interface StoreOffers {
  endsAt: string;
  deal: { item: string; full: number; price: number } | null;
  set: { items: string[]; full: number; price: number; minLevel: number } | null;
}

export interface LedgerEntry {
  id: number;
  amount: number;
  balanceAfter: number;
  type: LedgerType;
  gameId: string | null;
  createdAt: string;
  /** What the entry was for, when the server says: a won game, the bought item, the gift and who got it, the achievement, the mission. */
  won?: boolean;
  itemId?: string;
  /** A purchase of a whole set: its game. */
  setOf?: string;
  /** A plot on the world map, or a house for it. */
  land?: 'plot' | 'house';
  giftId?: string;
  toName?: string;
  achievementId?: string;
  missionId?: string;
}

export interface WalletPage {
  wallet: Wallet;
  entries: LedgerEntry[];
  nextBefore: number | null;
}

export interface PersonCardLite {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface BoardEntry {
  rank: number;
  user: PersonCardLite;
  value: number;
  level: number | null;
}

export interface Leaderboard {
  scope: string;
  board: BoardKind;
  period: BoardPeriod;
  season: string | null;
  week: string | null;
  entries: BoardEntry[];
  me: { rank: number; value: number } | null;
}

export interface SeasonInfo {
  season: { id: string; gameId: string; number: number; status: 'upcoming' | 'active' | 'ended'; startsAt: string; endsAt: string } | null;
  me: { xp: number; wins: number; games: number; coinsEarned: number; rank: number | null };
  rewards: { rankFrom: number; rankTo: number; coins: number; xp: number; item: string | null }[];
}

export interface GiftDef {
  id: string;
  price: number;
  animation: string;
  rarity: Rarity;
}

export interface GiftEntry {
  id: string;
  giftId: string;
  /** How many of it: more than one from a row of gifts in a game. */
  amount: number;
  price: number;
  note: string | null;
  createdAt: string;
  direction: 'sent' | 'received';
  seen: boolean;
  other: PersonCardLite | null;
  animation: string;
}

/** The gift of a message in a chat. */
export interface ChatGift {
  giftId: string;
  animation: string;
  senderId: string;
  recipientId: string;
  sender: PersonCardLite | null;
  recipient: PersonCardLite | null;
  note: string | null;
  accepted: boolean;
}

export interface GiftPage {
  gifts: GiftEntry[];
  unseen: number;
  nextBefore: string | null;
}

export interface PublicEconomy {
  level: number;
  xp: number;
  worn: Record<string, string>;
  careers: { gameId: string; level: number; xp: number; games: number; wins: number }[];
  showcase: { id: string; gameId: string; category: string; rarity: Rarity; meta: Record<string, unknown> }[];
  rare: { id: string; rarity: Rarity; meta: Record<string, unknown> }[];
  achievements: number;
}

/** Everything a finished game's reward says (the `detail` of the reward event), for the feedback animation. */
export interface RewardFeedbackData {
  gameId: string;
  xp: number;
  coins: number;
  globalXp: number;
  levelBefore: number;
  levelAfter: number;
  globalLevelBefore: number;
  globalLevelAfter: number;
  items: string[];
  achievements: string[];
  capped: boolean;
  truncated: boolean;
  multiplierPercent: number;
}
