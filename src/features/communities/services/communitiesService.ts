import { delay } from '@/shared/utils';

import type { Community } from '../types';

export interface CommunitiesService {
  listRecommended(): Promise<Community[]>;
}

const MOCK_COMMUNITIES: Community[] = [
  { id: 'com-pixel-pioneers', name: 'Pixel Pioneers', description: 'Retro games, speedruns and weekly co-op nights.', category: 'Gaming', memberCount: 18400, channelCount: 12, icon: 'game-controller', accent: 0 },
  { id: 'com-night-owls', name: 'Night Owls Radio', description: 'Share tracks and chat while the city sleeps.', category: 'Music', memberCount: 9200, channelCount: 6, icon: 'musical-notes', accent: 2 },
  { id: 'com-shipit', name: 'Ship It Studio', description: 'Indie makers sharing progress, demos and feedback.', category: 'Tech', memberCount: 6100, channelCount: 9, icon: 'code-slash', accent: 1 },
  { id: 'com-polyglots', name: 'Polyglot Café', description: 'Practice languages with friendly native speakers.', category: 'Learning', memberCount: 12750, channelCount: 8, icon: 'language', accent: 3 },
  { id: 'com-creator-lab', name: 'Creator Lab', description: 'Photographers, editors and video makers helping each other.', category: 'Creators', memberCount: 7300, channelCount: 7, icon: 'camera', accent: 4 },
];

export const mockCommunitiesService: CommunitiesService = {
  listRecommended: () => delay([...MOCK_COMMUNITIES]),
};

export const communitiesService: CommunitiesService = mockCommunitiesService;
