import { PUBLIC_PROFILE_EXTENSION, type PublicProfileSection } from '@/features/account/public';
import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { FriendsRow, FriendsStat } from './components/FriendsStat';
import { OnlineFriendsSection } from './components/OnlineFriendsSection';
import { BlockUserButton, FriendshipButton } from './components/FriendshipSection';
import { manifest } from './manifest';
import { FindFriendsScreen as FindFriendsScreenBase } from './screens/FindFriendsScreen';
import { FriendsScreen as FriendsScreenBase } from './screens/FriendsScreen';

const publicProfileSections: PublicProfileSection[] = [
  { id: 'friends.relationship', order: 20, area: 'actions', component: withSectionGate(manifest.id, FriendshipButton) },
  { id: 'friends.block', order: 10, area: 'menu', component: withSectionGate(manifest.id, BlockUserButton) },
];

export const friendsModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'friends.online', order: 8, component: withSectionGate(manifest.id, OnlineFriendsSection) }],
    profileStats: [{ id: 'friends.stat', order: 10, component: withSectionGate(manifest.id, FriendsStat) }],
    profileLinks: [{ id: 'friends.list', order: 20, component: withSectionGate(manifest.id, FriendsRow) }],
  },
  extensions: { [PUBLIC_PROFILE_EXTENSION]: publicProfileSections },
};

export { friendKeys, useBlockUser, useFriends, useFriendsAmong, useFriendsSummary, usePresenceHeartbeat, useRelationship, useRequestsFrom, useRespondToRequest, useUnblockUser, useUserSearch } from './hooks/friendQueries';
export const FindFriendsScreen = withModuleGate(manifest.id, FindFriendsScreenBase);
export const FriendsScreen = withModuleGate(manifest.id, FriendsScreenBase);
export { AddFriendAction } from './components/AddFriendAction';
export type { Friend, PersonCard, SearchResult } from './types';
export { useFriendPlaces, type FriendPlace } from './hooks/useFriendPlaces';
