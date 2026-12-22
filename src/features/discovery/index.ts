import { withModuleGate, type FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { ExploreScreen as ExploreScreenBase } from './screens/ExploreScreen';
import { SearchScreen as SearchScreenBase } from './screens/SearchScreen';

export const discoveryModule: FeatureModule = { manifest };

export const ExploreScreen = withModuleGate(manifest.id, ExploreScreenBase);
export const SearchScreen = withModuleGate(manifest.id, SearchScreenBase);
