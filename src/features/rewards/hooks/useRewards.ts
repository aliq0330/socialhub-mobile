import { useQuery } from '@tanstack/react-query';

import { rewardsService } from '../services/rewardsService';

export const rewardsKeys = {
  all: ['rewards'] as const,
  summary: () => [...rewardsKeys.all, 'summary'] as const,
  achievements: () => [...rewardsKeys.all, 'achievements'] as const,
};

export function useRewardsSummary() {
  return useQuery({ queryKey: rewardsKeys.summary(), queryFn: () => rewardsService.getSummary() });
}

export function useAchievements() {
  return useQuery({ queryKey: rewardsKeys.achievements(), queryFn: () => rewardsService.listAchievements() });
}
