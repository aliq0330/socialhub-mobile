import { withSectionGate, type FeatureModule } from '@/core/modules';

import { RewardsSection } from './components/RewardsSection';
import { manifest } from './manifest';

export const rewardsModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'rewards.summary', order: 20, component: withSectionGate(manifest.id, RewardsSection) }],
  },
};

export { useAchievements, useOwnedRewardItems, useRefreshRewards, useRewardsSummary, useUnlockReward } from './hooks/useRewards';
export { RewardPaintShop } from './components/RewardShop';
export type { Achievement, RecentReward, RewardItem, RewardsSummary } from './types';
