/** Server JSON (snake_case, untrusted shape) -> typed economy views. Defensive: a missing or unknown field gets a safe default, an older app on a newer server keeps working. */
import type {
  AchievementEntry, Bag, BoardEntry, BoardKind, BoardPeriod, CareerSummary, ChatGift, ClaimResult, DailyLogin, EconomyItem, EconomyMe, GameCareer, GiftDef, GiftEntry,
  GiftPage, ItemContext, Leaderboard, LedgerEntry, LedgerType, LoginClaim, MissionBoard, MissionPeriod, MissionsWaiting, PersonCardLite, PublicEconomy, PurchaseResult, Rarity,
  RecentGameReward, RewardFeedbackData, RuleKind, ScopeItems, SeasonInfo, StoreOffers, UnlockRule, UsageScope, WalletPage,
} from '../types/economy.ts';

type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const int = (v: unknown, fb = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : fb);
const nint = (v: unknown): number | null => (v === null || v === undefined ? null : int(v, 0));
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);
const nstr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');

const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const rarity = (v: unknown): Rarity => (RARITIES.includes(v as Rarity) ? (v as Rarity) : 'common');
const USAGE: readonly UsageScope[] = ['game_only', 'socialhub_global', 'multi_context'];
const RULES: readonly RuleKind[] = ['starter', 'level', 'wins', 'achievement', 'mission', 'event', 'coin', 'collection'];
const CONTEXTS: readonly ItemContext[] = ['game', 'profile', 'venue'];
const LEDGER: readonly LedgerType[] = [
  'game_reward', 'mission_reward', 'daily_login', 'achievement_reward', 'store_purchase', 'gift', 'event_reward', 'season_reward', 'admin_adjustment',
];
const PERIODS: readonly MissionPeriod[] = ['daily', 'weekly', 'once', 'event'];

export function mapPerson(v: unknown): PersonCardLite | null {
  const p = obj(v);
  if (typeof p.id !== 'string') return null;
  return { id: p.id, username: str(p.username), displayName: nstr(p.display_name), avatarUrl: nstr(p.avatar_url) };
}

function mapLevel(v: J): { level: number; xp: number; levelXp: number; nextLevelXp: number | null } {
  return { level: Math.max(1, int(v.level, 1)), xp: Math.max(0, int(v.xp)), levelXp: Math.max(0, int(v.level_xp)), nextLevelXp: v.next_level_xp === null || v.next_level_xp === undefined ? null : int(v.next_level_xp) };
}

export function mapEconomyMe(raw: unknown): EconomyMe {
  const r = obj(raw);
  const w = obj(r.wallet);
  const g = obj(r.global);
  const careers: CareerSummary[] = arr(r.careers).map(obj).filter((c) => typeof c.game_id === 'string').map((c) => {
    const cfg = obj(c.cfg);
    return {
      gameId: c.game_id as string,
      ...mapLevel({ ...cfg, xp: c.xp }),
      games: Math.max(0, int(c.games)),
      wins: Math.max(0, int(c.wins)),
    };
  });
  return {
    wallet: { balance: Math.max(0, int(w.balance)), totalEarned: Math.max(0, int(w.total_earned)), totalSpent: Math.max(0, int(w.total_spent)) },
    global: { ...mapLevel(g), streakDays: Math.max(0, int(g.streak_days)), bestStreak: Math.max(0, int(g.best_streak)) },
    careers,
    games: strs(r.games),
    worn: Object.fromEntries(Object.entries(obj(r.worn)).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
    loginClaimable: r.login_claimable === true,
    missionsReady: Math.max(0, int(r.missions_ready)),
    giftsUnseen: Math.max(0, int(r.gifts_unseen)),
    showcase: strs(r.showcase),
  };
}

function mapRecent(v: unknown): RecentGameReward {
  const e = obj(v);
  const d = obj(e.detail);
  return {
    xp: Math.max(0, int(e.xp)),
    coins: int(e.coins),
    place: typeof d.place === 'number' ? int(d.place) : null,
    players: Math.max(0, int(d.drivers ?? d.players)),
    won: d.won === true,
    capped: d.capped === true,
    createdAt: str(e.created_at),
  };
}

export function mapGameCareer(raw: unknown): GameCareer {
  const r = obj(raw);
  const p = obj(r.progress);
  const t = obj(r.today);
  const w = obj(r.week);
  const it = obj(r.items);
  return {
    gameId: str(r.game_id),
    rewarded: r.rewarded === true,
    progress: {
      ...mapLevel(p),
      games: Math.max(0, int(p.games)),
      wins: Math.max(0, int(p.wins)),
      losses: Math.max(0, int(p.losses)),
      podiums: Math.max(0, int(p.podiums)),
      winRate: Math.max(0, Math.min(100, int(p.win_rate))),
      bestScore: nint(p.best_score),
      winStreak: Math.max(0, int(p.win_streak)),
      bestWinStreak: Math.max(0, int(p.best_win_streak)),
      lastPlayedAt: nstr(p.last_played_at),
    },
    today: { games: Math.max(0, int(t.games)), xp: Math.max(0, int(t.xp)), coins: Math.max(0, int(t.coins)), cap: nint(t.cap), xpCap: nint(t.xp_cap), coinCap: nint(t.coin_cap) },
    week: { xp: Math.max(0, int(w.xp)), wins: Math.max(0, int(w.wins)), games: Math.max(0, int(w.games)) },
    rank: nint(r.rank),
    configVersion: nint(r.config_version),
    items: { owned: Math.max(0, int(it.owned)), total: Math.max(0, int(it.total)) },
    recent: arr(r.recent).map(mapRecent),
  };
}

function mapRule(v: unknown): UnlockRule | null {
  const r = obj(v);
  if (!RULES.includes(r.kind as RuleKind)) return null;
  return {
    kind: r.kind as RuleKind,
    level: nint(r.level),
    wins: nint(r.wins),
    ref: nstr(r.ref),
    price: Math.max(0, int(r.price)),
    minLevel: Math.max(1, int(r.min_level, 1)),
    current: Math.max(0, int(r.current)),
    goal: Math.max(1, int(r.goal, 1)),
    met: r.met === true,
  };
}

export function mapItem(v: unknown): EconomyItem | null {
  const i = obj(v);
  if (typeof i.id !== 'string') return null;
  return {
    id: i.id,
    gameId: str(i.game_id),
    category: str(i.category),
    slot: str(i.slot),
    globalSlot: nstr(i.global_slot),
    rarity: rarity(i.rarity),
    usageScope: USAGE.includes(i.usage_scope as UsageScope) ? (i.usage_scope as UsageScope) : 'game_only',
    contexts: strs(i.contexts).filter((c): c is ItemContext => CONTEXTS.includes(c as ItemContext)),
    meta: obj(i.meta),
    sort: int(i.sort),
    owned: i.owned === true,
    source: nstr(i.source),
    equipped: i.equipped === true,
    rules: arr(i.rules).map(mapRule).filter((x): x is UnlockRule => x !== null),
    listed: i.listed === true,
    featured: i.featured === true,
  };
}

export function mapScopeItems(raw: unknown): ScopeItems {
  const r = obj(raw);
  return {
    scope: str(r.scope),
    level: Math.max(1, int(r.level, 1)),
    coins: Math.max(0, int(r.coins)),
    equipped: Object.fromEntries(Object.entries(obj(r.equipped)).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
    items: arr(r.items).map(mapItem).filter((x): x is EconomyItem => x !== null),
  };
}

export function mapBag(raw: unknown): Bag {
  const r = obj(raw);
  return {
    items: arr(r.items).map(obj).filter((i) => typeof i.id === 'string').map((i) => ({
      id: i.id as string,
      gameId: str(i.game_id),
      slot: str(i.slot),
      globalSlot: nstr(i.global_slot),
      rarity: rarity(i.rarity),
      acquiredAt: str(i.acquired_at),
      worn: i.worn === true,
      onProfile: i.on_profile === true,
    })),
    totals: Object.fromEntries(Object.entries(obj(r.totals)).map(([game, n]) => [game, Math.max(0, int(n))])),
  };
}

export function mapMissionsWaiting(raw: unknown): MissionsWaiting {
  return arr(raw).filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === 'string').map(([gameId, count]) => ({ gameId, count: Math.max(0, int(count)) }));
}

export function mapMissions(raw: unknown): MissionBoard {
  const d = obj(obj(raw).daily);
  const missions = arr(obj(raw).missions).map(obj).filter((m) => typeof m.id === 'string').map((m) => ({
    id: m.id as string,
    gameId: str(m.game_id, 'global'),
    kind: str(m.kind),
    period: PERIODS.includes(m.period as MissionPeriod) ? (m.period as MissionPeriod) : 'daily',
    target: Math.max(1, int(m.target, 1)),
    progress: Math.max(0, int(m.progress)),
    completed: m.completed === true,
    claimed: m.claimed === true,
    rewardXp: Math.max(0, int(m.reward_xp)),
    rewardCoins: Math.max(0, int(m.reward_coins)),
    rewardItem: nstr(m.reward_item),
    resetsAt: nstr(m.resets_at),
  }));
  return { missions, daily: int(d.cap) > 0 ? { claimed: Math.max(0, int(d.claimed)), cap: int(d.cap) } : null };
}

export function mapAchievements(raw: unknown): AchievementEntry[] {
  return arr(obj(raw).achievements).map(obj).filter((a) => typeof a.id === 'string').map((a) => ({
    id: a.id as string,
    gameId: str(a.game_id, 'global'),
    metric: str(a.metric),
    goal: Math.max(1, int(a.goal, 1)),
    progress: Math.max(0, int(a.progress)),
    rarity: rarity(a.rarity),
    icon: str(a.icon, 'trophy-outline'),
    unlockedAt: nstr(a.unlocked_at),
    rewardXp: Math.max(0, int(a.reward_xp)),
    rewardCoins: Math.max(0, int(a.reward_coins)),
    rewardItem: nstr(a.reward_item),
  }));
}

export function mapDailyLogin(raw: unknown): DailyLogin {
  const r = obj(raw);
  return {
    today: str(r.today),
    claimable: r.claimable === true,
    streak: Math.max(0, int(r.streak)),
    bestStreak: Math.max(0, int(r.best_streak)),
    totalDays: Math.max(0, int(r.total_days)),
    nextDayIndex: Math.max(1, int(r.next_day_index, 1)),
    graceDays: Math.max(0, int(r.grace_days)),
    cycle: arr(r.cycle).map(obj).map((c) => ({ dayIndex: int(c.day_index), coins: Math.max(0, int(c.coins)), xp: Math.max(0, int(c.xp)), item: nstr(c.item) })),
    calendar: arr(r.calendar).map(obj).map((c) => ({ day: str(c.day), streak: int(c.streak), dayIndex: int(c.day_index), coins: int(c.coins), xp: int(c.xp) })),
  };
}

export function mapLoginClaim(raw: unknown): LoginClaim {
  const r = obj(raw);
  return {
    streak: int(r.streak), dayIndex: int(r.day_index), coins: int(r.coins), xp: int(r.xp), item: nstr(r.item),
    achievements: strs(r.achievements), items: strs(r.items), balance: int(r.balance),
  };
}

export function mapClaim(raw: unknown): ClaimResult {
  const r = obj(raw);
  return { xp: int(r.xp), coins: int(r.coins), item: nstr(r.item), achievements: strs(r.achievements), items: strs(r.items), balance: int(r.balance) };
}

export function mapPurchase(raw: unknown): PurchaseResult {
  const r = obj(raw);
  return { item: str(r.item), price: int(r.price), coins: int(r.coins), replayed: r.replayed === true };
}

export function mapStoreOffers(raw: unknown): StoreOffers {
  const r = obj(raw);
  const d = obj(r.deal);
  const s = obj(r.set);
  const items = arr(s.items).filter((x): x is string => typeof x === 'string');
  const deal = { item: str(d.item), full: int(d.full), price: int(d.price) };
  return {
    endsAt: str(r.ends_at),
    deal: deal.item && deal.price > 0 && deal.price < deal.full ? deal : null,
    set: items.length > 1 && int(s.price) > 0 ? { items, full: int(s.full), price: int(s.price), minLevel: Math.max(1, int(s.min_level, 1)) } : null,
  };
}

/** The parts of a ledger entry's detail the wallet words its line with; only what is there. */
function ledgerDetail(d: J): Partial<LedgerEntry> {
  const out: Partial<LedgerEntry> = {};
  if (d.won === true) out.won = true;
  if (typeof d.item === 'string') out.itemId = d.item;
  if (typeof d.set === 'string') out.setOf = d.set;
  if (typeof d.land === 'string') out.land = 'plot';
  if (typeof d.land_style === 'string') out.land = 'house';
  if (typeof d.gift === 'string') out.giftId = d.gift;
  if (typeof d.to_name === 'string') out.toName = d.to_name;
  if (typeof d.achievement === 'string') out.achievementId = d.achievement;
  if (typeof d.mission === 'string') out.missionId = d.mission;
  return out;
}

export function mapWalletPage(raw: unknown): WalletPage {
  const r = obj(raw);
  const entries: LedgerEntry[] = arr(r.entries).map(obj).filter((e) => typeof e.id === 'number' && LEDGER.includes(e.type as LedgerType)).map((e) => ({
    id: e.id as number, amount: int(e.amount), balanceAfter: Math.max(0, int(e.balance_after)), type: e.type as LedgerType, gameId: nstr(e.game_id), createdAt: str(e.created_at),
    ...ledgerDetail(obj(e.detail)),
  }));
  return {
    wallet: { balance: Math.max(0, int(r.balance)), totalEarned: Math.max(0, int(r.total_earned)), totalSpent: Math.max(0, int(r.total_spent)) },
    entries,
    nextBefore: nint(r.next_before),
  };
}

const BOARDS: readonly BoardKind[] = ['xp', 'wins', 'coins'];
const BOARD_PERIODS: readonly BoardPeriod[] = ['all', 'week', 'season'];

export function mapLeaderboard(raw: unknown): Leaderboard {
  const r = obj(raw);
  const entries: BoardEntry[] = arr(r.entries).map(obj).map((e) => ({ rank: int(e.rank), user: mapPerson(e.user), value: int(e.value), level: nint(e.level) }))
    .filter((e): e is BoardEntry => e.user !== null && e.rank > 0);
  const me = obj(r.me);
  return {
    scope: str(r.scope),
    board: BOARDS.includes(r.board as BoardKind) ? (r.board as BoardKind) : 'xp',
    period: BOARD_PERIODS.includes(r.period as BoardPeriod) ? (r.period as BoardPeriod) : 'all',
    season: nstr(r.season),
    week: nstr(r.week),
    entries,
    me: typeof me.rank === 'number' ? { rank: int(me.rank), value: int(me.value) } : null,
  };
}

export function mapSeasonInfo(raw: unknown): SeasonInfo {
  const r = obj(raw);
  const s = obj(r.season);
  const me = obj(r.me);
  const status = s.status === 'upcoming' || s.status === 'ended' ? s.status : 'active';
  return {
    season: typeof s.id === 'string' ? { id: s.id, gameId: str(s.game_id), number: int(s.number, 1), status, startsAt: str(s.starts_at), endsAt: str(s.ends_at) } : null,
    me: { xp: Math.max(0, int(me.xp)), wins: Math.max(0, int(me.wins)), games: Math.max(0, int(me.games)), coinsEarned: Math.max(0, int(me.coins_earned)), rank: nint(me.rank) },
    rewards: arr(r.rewards).map(obj).map((w) => ({ rankFrom: int(w.rank_from), rankTo: int(w.rank_to), coins: int(w.coins), xp: int(w.xp), item: nstr(w.item) })),
  };
}

export function mapGiftCatalog(raw: unknown): GiftDef[] {
  return arr(obj(raw).gifts).map(obj).filter((g) => typeof g.id === 'string').map((g) => ({ id: g.id as string, price: Math.max(0, int(g.price)), animation: str(g.animation), rarity: rarity(g.rarity) }));
}

/** A gift as the card in a chat shows it. The note comes only to the two people it is between. */
export function mapChatGift(raw: unknown): ChatGift {
  const r = obj(raw);
  return {
    giftId: str(r.gift_id), animation: str(r.animation), senderId: str(r.sender_id), recipientId: str(r.recipient_id), sender: mapPerson(r.sender), recipient: mapPerson(r.recipient),
    note: nstr(r.note), accepted: r.accepted === true,
  };
}

export function mapGiftPage(raw: unknown): GiftPage {
  const r = obj(raw);
  return {
    gifts: arr(r.gifts).map(obj).filter((g) => typeof g.id === 'string').map((g): GiftEntry => ({
      id: g.id as string, giftId: str(g.gift_id), amount: Math.max(1, int(g.amount)), price: int(g.price), note: nstr(g.note), createdAt: str(g.created_at),
      direction: g.direction === 'sent' ? 'sent' : 'received', seen: g.seen === true, other: mapPerson(g.other), animation: str(g.animation),
    })),
    unseen: Math.max(0, int(r.unseen)),
    nextBefore: nstr(r.next_before),
  };
}

/** The public economy view of a profile (null = the profile is private to the caller). */
export function mapPublicEconomy(raw: unknown): PublicEconomy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = obj(raw);
  return {
    level: Math.max(1, int(r.level, 1)),
    xp: Math.max(0, int(r.xp)),
    worn: Object.fromEntries(Object.entries(obj(r.worn)).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
    careers: arr(r.careers).map(obj).filter((c) => typeof c.game_id === 'string').map((c) => ({ gameId: c.game_id as string, level: Math.max(1, int(c.level, 1)), xp: Math.max(0, int(c.xp)), games: Math.max(0, int(c.games)), wins: Math.max(0, int(c.wins)) })),
    showcase: arr(r.showcase).map(obj).filter((s) => typeof s.id === 'string').map((s) => ({ id: s.id as string, gameId: str(s.game_id), category: str(s.category), rarity: rarity(s.rarity), meta: obj(s.meta) })),
    rare: arr(r.rare).map(obj).filter((s) => typeof s.id === 'string').map((s) => ({ id: s.id as string, rarity: rarity(s.rarity), meta: obj(s.meta) })),
    achievements: Math.max(0, int(r.achievements)),
  };
}

/** game_my_reward(sid) / the reward event of a result -> what the feedback animation needs. Null when nothing was booked. */
export function mapRewardFeedback(raw: unknown): RewardFeedbackData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = obj(raw);
  const d = obj(r.detail);
  if (Object.keys(d).length === 0) return null;
  const levelAfter = Math.max(1, int(d.level_after, 1));
  const globalAfter = Math.max(1, int(d.global_level_after, 1));
  return {
    gameId: str(d.game_id),
    xp: Math.max(0, int(r.xp)),
    coins: Math.max(0, int(r.coins)),
    globalXp: Math.max(0, int(d.global_xp)),
    levelBefore: Math.max(1, int(d.level_before, levelAfter)),
    levelAfter,
    globalLevelBefore: Math.max(1, int(d.global_level_before, globalAfter)),
    globalLevelAfter: globalAfter,
    items: strs(d.items),
    achievements: strs(d.achievements),
    capped: d.capped === true,
    truncated: d.truncated === true,
    multiplierPercent: Math.max(100, int(d.xp_x100, 100)),
  };
}
