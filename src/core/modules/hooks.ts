import { useMemo, useSyncExternalStore } from 'react';

import { moduleRegistry } from './instance';
import type {
  ContributionSlot,
  ModuleId,
  SectionContribution,
} from './types';

/** Re-renders when modules are registered, enabled or disabled. */
export function useModuleRegistryVersion(): number {
  return useSyncExternalStore(moduleRegistry.subscribe, moduleRegistry.getSnapshot);
}

export function useIsModuleAvailable(id: ModuleId): boolean {
  return useSyncExternalStore(moduleRegistry.subscribe, () => moduleRegistry.isAvailable(id));
}

export function useContributions(slot: ContributionSlot): SectionContribution[] {
  const version = useModuleRegistryVersion();
  return useMemo(() => moduleRegistry.getContributions(slot), [slot, version]);
}
