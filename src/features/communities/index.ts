import { withModuleGate, withSectionGate, type FeatureModule } from '@/core/modules';

import { CommunitiesStat } from './components/CommunitiesStat';
import { RecommendedCommunitiesSection } from './components/RecommendedCommunitiesSection';
import { manifest } from './manifest';
import { ChannelScreen as ChannelScreenBase } from './screens/ChannelScreen';
import { CommunitiesScreen as CommunitiesScreenBase } from './screens/CommunitiesScreen';
import { CommunityCreateScreen as CommunityCreateScreenBase } from './screens/CommunityCreateScreen';
import { CommunityManageScreen as CommunityManageScreenBase } from './screens/CommunityManageScreen';
import { CommunityMembersScreen as CommunityMembersScreenBase } from './screens/CommunityMembersScreen';
import { CommunityScreen as CommunityScreenBase } from './screens/CommunityScreen';
import { JoinCommunityScreen as JoinCommunityScreenBase } from './screens/JoinCommunityScreen';

export const communitiesModule: FeatureModule = {
  manifest,
  contributions: {
    profileStats: [{ id: 'communities.stat', order: 20, component: withSectionGate(manifest.id, CommunitiesStat) }],
    homeSections: [{ id: 'communities.recommended', order: 30, component: RecommendedCommunitiesSection }],
  },
};

export const CommunitiesScreen = withModuleGate(manifest.id, CommunitiesScreenBase);
export const CommunityScreen = withModuleGate(manifest.id, CommunityScreenBase);
export const CommunityCreateScreen = withModuleGate(manifest.id, CommunityCreateScreenBase);
export const CommunityMembersScreen = withModuleGate(manifest.id, CommunityMembersScreenBase);
export const CommunityManageScreen = withModuleGate(manifest.id, CommunityManageScreenBase);
export const ChannelScreen = withModuleGate(manifest.id, ChannelScreenBase);
export const JoinCommunityScreen = withModuleGate(manifest.id, JoinCommunityScreenBase);
export { useMyCommunities, useRecommendedCommunities } from './hooks/communityQueries';
export type { Community, CommunityCategory } from './types';
