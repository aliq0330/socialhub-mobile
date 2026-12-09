import type { FeatureModule } from '@/core/modules';

import { RewardsSection } from './components/RewardsSection';
import { manifest } from './manifest';

export const rewardsModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'rewards.summary', order: 20, component: RewardsSection }],
  },
};

export { useAchievements, useRewardsSummary } from './hooks/useRewards';
export type { Achievement, RewardsSummary } from './types';
