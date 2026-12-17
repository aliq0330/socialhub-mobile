import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { PublicEconomySection } from './components/PublicEconomySection';
import { LevelBadge, XpStat } from './components/ProfileStatsBits';
import { RewardsSection } from './components/RewardsSection';
import { manifest } from './manifest';
import { GameCareerScreen as GameCareerScreenBase } from './screens/GameCareerScreen';
import { GameItemsScreen as GameItemsScreenBase } from './screens/GameItemsScreen';
import { GiftsScreen as GiftsScreenBase } from './screens/GiftsScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { RewardsCenterScreen as RewardsCenterScreenBase } from './screens/RewardsCenterScreen';
import { ShowcaseScreen as ShowcaseScreenBase } from './screens/ShowcaseScreen';
import { WalletScreen as WalletScreenBase } from './screens/WalletScreen';

const publicProfileSection: PublicProfileSection = { id: 'rewards.public', order: 25, component: withSectionGate(manifest.id, PublicEconomySection) };

export const rewardsModule: FeatureModule = {
  manifest,
  contributions: {
    profileBadges: [{ id: 'rewards.level', order: 10, component: withSectionGate(manifest.id, LevelBadge) }],
    profileStats: [{ id: 'rewards.xp', order: 30, component: withSectionGate(manifest.id, XpStat) }],
    profileSections: [{ id: 'rewards.summary', order: 20, component: withSectionGate(manifest.id, RewardsSection) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

export const RewardsCenterScreen = withModuleGate(manifest.id, RewardsCenterScreenBase);
export const GameCareerScreen = withModuleGate(manifest.id, GameCareerScreenBase);
export const GameItemsScreen = withModuleGate(manifest.id, GameItemsScreenBase);
export const RewardsLeaderboardScreen = withModuleGate(manifest.id, LeaderboardScreen);
export const WalletScreen = withModuleGate(manifest.id, WalletScreenBase);
export const GiftsScreen = withModuleGate(manifest.id, GiftsScreenBase);
export const ShowcaseScreen = withModuleGate(manifest.id, ShowcaseScreenBase);

export { useAchievements, useOwnedRewardItems, useRefreshRewards, useRewardsSummary, useUnlockReward } from './hooks/useRewards';
export { RewardPaintShop } from './components/RewardShop';
export type { Achievement, RecentReward, RewardItem, RewardsSummary } from './types';
export { useEconomyMe, useGameCareer, useOwnedScopeItemIds, useRefreshEconomy, useScopeItems, useSessionReward } from './hooks/useEconomy';
export { RewardFeedbackView, SessionRewardFeedback } from './components/RewardFeedback';
export type { EconomyItem, EconomyMe, GameCareer, RewardFeedbackData, ScopeItems } from './types/economy';
