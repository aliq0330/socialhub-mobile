import { withModuleGate, type FeatureModule } from '@/core/modules';

import { RecommendedCommunitiesSection } from './components/RecommendedCommunitiesSection';
import { manifest } from './manifest';
import { CommunitiesScreen as CommunitiesScreenBase } from './screens/CommunitiesScreen';

export const communitiesModule: FeatureModule = {
  manifest,
  contributions: {
    homeSections: [{ id: 'communities.recommended', order: 30, component: RecommendedCommunitiesSection }],
  },
};

export const CommunitiesScreen = withModuleGate(manifest.id, CommunitiesScreenBase);
export { useRecommendedCommunities } from './hooks/useCommunities';
export type { Community, CommunityCategory } from './types';
