import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import type { FeatureModule } from '@/core/modules';

import { FriendsSection } from './components/FriendsSection';
import { FriendshipSection } from './components/FriendshipSection';
import { manifest } from './manifest';

const publicProfileSection: PublicProfileSection = { id: 'friends.relationship', order: 20, component: FriendshipSection };

export const friendsModule: FeatureModule = {
  manifest,
  contributions: {
    profileSections: [{ id: 'friends.list', order: 30, component: FriendsSection }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

export { useFriendsList, usePresenceHeartbeat, useUserSearch } from './hooks/friendQueries';
export { FindFriendsScreen } from './screens/FindFriendsScreen';
export { FriendsScreen } from './screens/FriendsScreen';
export type { Friend, PersonCard } from './types';
