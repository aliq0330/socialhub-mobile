import { withModuleGate, type FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { ExploreScreen as ExploreScreenBase } from './screens/ExploreScreen';

export const discoveryModule: FeatureModule = { manifest };

export const ExploreScreen = withModuleGate(manifest.id, ExploreScreenBase);
export { useTrendingTopics } from './hooks/useDiscovery';
export type { ExploreCategory, TrendingTopic } from './types';
