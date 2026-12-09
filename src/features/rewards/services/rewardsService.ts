import { delay } from '@/shared/utils';

import type { Achievement, RewardsSummary } from '../types';

export interface RewardsService {
  getSummary(): Promise<RewardsSummary>;
  listAchievements(): Promise<Achievement[]>;
}

const MOCK_SUMMARY: RewardsSummary = { level: 7, xp: 1340, xpForNextLevel: 2000, streakDays: 5 };

const MOCK_ACHIEVEMENTS: Achievement[] = [
  { id: 'ach-first-room', title: 'Room regular', description: 'Join 10 voice rooms', icon: 'mic', progress: 10, goal: 10 },
  { id: 'ach-game-night', title: 'Game night host', description: 'Host 3 events', icon: 'calendar', progress: 1, goal: 3 },
  { id: 'ach-socialite', title: 'Socialite', description: 'Make 25 friends', icon: 'people', progress: 18, goal: 25 },
];

export const mockRewardsService: RewardsService = {
  getSummary: () => delay({ ...MOCK_SUMMARY }, 350),
  listAchievements: () => delay([...MOCK_ACHIEVEMENTS], 400),
};

export const rewardsService: RewardsService = mockRewardsService;
