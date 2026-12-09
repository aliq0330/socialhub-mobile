export type CommunityCategory = 'Gaming' | 'Music' | 'Tech' | 'Learning' | 'Creators';

export interface Community {
  id: string;
  name: string;
  description: string;
  category: CommunityCategory;
  memberCount: number;
  channelCount: number;
  icon: string;
  accent: number;
}
