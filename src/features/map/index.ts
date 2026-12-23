import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const mapModule: FeatureModule = { manifest };

/** The Dünya tab: the map, or the list of venues while the map is off or cannot open. */
export { WorldTabScreen } from './screens/WorldTabScreen';
