import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';

import { EXPLORE_CATEGORIES } from '../services/discoveryService';
import type { ExploreCategory } from '../types';

/** Categories whose target module is currently available. */
export function useAvailableCategories(): ExploreCategory[] {
  useModuleRegistryVersion(); // re-render when modules are toggled
  return EXPLORE_CATEGORIES.filter((category) => moduleRegistry.isAvailable(category.moduleId));
}
