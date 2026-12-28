import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { HomeStreet } from './street/HomeStreet';

export const mapModule: FeatureModule = {
  manifest,
  // before the venues of the world module, which open the Home tab while the map is off
  contributions: { homeHero: [{ id: 'map.street', order: -10, component: HomeStreet }] },
};

/** The Dünya tab: the map, or the list of venues while the map is off or cannot open. */
export { WorldTabScreen } from './screens/WorldTabScreen';
