import type { FeatureModule } from '@/core/modules';

import { FriendsSection } from './components/FriendsSection';
import { manifest } from './manifest';

export const friendsModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'friends.list', order: 30, component: FriendsSection }],
  },
};

export { useFriends } from './hooks/useFriends';
export type { Friend } from './types';
