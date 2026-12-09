import { delay } from '@/shared/utils';

import type { Friend } from '../types';

export interface FriendsService {
  listFriends(): Promise<Friend[]>;
}

const MOCK_FRIENDS: Friend[] = [
  { id: 'fr-maya', displayName: 'Maya Chen', handle: 'mayachen', online: true, activity: 'Hosting Late-night lo-fi' },
  { id: 'fr-diego', displayName: 'Diego Alvarez', handle: 'diegodev', online: true, activity: 'Playing WordForge' },
  { id: 'fr-sofia', displayName: 'Sofia Rossi', handle: 'sofiar', online: false },
  { id: 'fr-kai', displayName: 'Kai Tanaka', handle: 'kai', online: true },
  { id: 'fr-lena', displayName: 'Lena Fischer', handle: 'lenaf', online: false },
];

export const mockFriendsService: FriendsService = {
  listFriends: () => delay([...MOCK_FRIENDS]),
};

export const friendsService: FriendsService = mockFriendsService;
