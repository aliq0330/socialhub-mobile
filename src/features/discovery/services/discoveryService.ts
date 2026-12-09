import { ROUTES } from '@/core/config';
import { delay } from '@/shared/utils';

import type { ExploreCategory, TrendingTopic } from '../types';

export interface DiscoveryService {
  listTrendingTopics(): Promise<TrendingTopic[]>;
}

/**
 * Static catalogue of places Explore can send people to. It only references
 * module ids and route paths, never feature code.
 */
export const EXPLORE_CATEGORIES: readonly ExploreCategory[] = [
  { id: 'venues', title: 'Virtual places', description: 'Wedding hall, courtroom, concert, cinema...', icon: 'business', accent: 4, moduleId: 'venues', href: ROUTES.venues },
  { id: 'voice', title: 'Voice rooms', description: 'Drop into live conversations', icon: 'mic', accent: 0, moduleId: 'voice', href: ROUTES.voiceRooms },
  { id: 'events', title: 'Events', description: 'Game nights, meetups, tournaments', icon: 'calendar', accent: 3, moduleId: 'events', href: ROUTES.events },
  { id: 'games', title: 'Games', description: 'Play with friends online', icon: 'game-controller', accent: 2, moduleId: 'games', href: ROUTES.games },
  { id: 'communities', title: 'Communities', description: 'Find your people', icon: 'people-circle', accent: 1, moduleId: 'communities', href: ROUTES.communities },
];

const MOCK_TOPICS: TrendingTopic[] = [
  { id: 't-lofi', label: '#lofi', postCount: 12400 },
  { id: 't-indiedev', label: '#indiedev', postCount: 8900 },
  { id: 't-triviafriday', label: '#triviafriday', postCount: 6100 },
  { id: 't-languageswap', label: '#languageswap', postCount: 4800 },
  { id: 't-speedrun', label: '#speedrun', postCount: 3900 },
  { id: 't-photowalk', label: '#photowalk', postCount: 2700 },
];

export const mockDiscoveryService: DiscoveryService = {
  listTrendingTopics: () => delay([...MOCK_TOPICS], 400),
};

export const discoveryService: DiscoveryService = mockDiscoveryService;
