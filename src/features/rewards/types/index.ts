export interface RewardsSummary {
  level: number;
  xp: number;
  xpForNextLevel: number;
  streakDays: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  progress: number;
  goal: number;
}
