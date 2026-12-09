import { useQuery } from '@tanstack/react-query';

import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';

import { discoveryService, EXPLORE_CATEGORIES } from '../services/discoveryService';
import type { ExploreCategory } from '../types';

export const discoveryKeys = {
  all: ['discovery'] as const,
  trending: () => [...discoveryKeys.all, 'trending'] as const,
};

export function useTrendingTopics() {
  return useQuery({ queryKey: discoveryKeys.trending(), queryFn: () => discoveryService.listTrendingTopics() });
}

/** Categories whose target module is currently available. */
export function useAvailableCategories(): ExploreCategory[] {
  useModuleRegistryVersion(); // re-render when modules are toggled
  return EXPLORE_CATEGORIES.filter((category) => moduleRegistry.isAvailable(category.moduleId));
}
