import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { FriendsSection } from './components/FriendsSection';
import { FriendsStat } from './components/FriendsStat';
import { OnlineFriendsSection } from './components/OnlineFriendsSection';
import { FriendshipSection } from './components/FriendshipSection';
import { manifest } from './manifest';
import { FindFriendsScreen as FindFriendsScreenBase } from './screens/FindFriendsScreen';
import { FriendsScreen as FriendsScreenBase } from './screens/FriendsScreen';

const publicProfileSection: PublicProfileSection = { id: 'friends.relationship', order: 20, component: withSectionGate(manifest.id, FriendshipSection) };

export const friendsModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'friends.online', order: 8, component: withSectionGate(manifest.id, OnlineFriendsSection) }],
    profileStats: [{ id: 'friends.stat', order: 10, component: withSectionGate(manifest.id, FriendsStat) }],
    profileSections: [{ id: 'friends.list', order: 30, component: withSectionGate(manifest.id, FriendsSection) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: [publicProfileSection] },
};

export { useBlockUser, useFriendsList, usePresenceHeartbeat, useUserSearch } from './hooks/friendQueries';
export const FindFriendsScreen = withModuleGate(manifest.id, FindFriendsScreenBase);
export const FriendsScreen = withModuleGate(manifest.id, FriendsScreenBase);
export { AddFriendAction } from './components/AddFriendAction';
export type { Friend, PersonCard, SearchResult } from './types';
export { useFriendPlaces, type FriendPlace } from './hooks/useFriendPlaces';
