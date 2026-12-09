import { useMemo, useSyncExternalStore } from 'react';

import { moduleRegistry } from './instance';
import type {
  ContributionSlot,
  ModuleId,
  ModuleManifest,
  ModuleUnavailableReason,
  SectionContribution,
} from './types';

/** Re-renders when modules are registered, enabled or disabled. */
export function useModuleRegistryVersion(): number {
  return useSyncExternalStore(moduleRegistry.subscribe, moduleRegistry.getSnapshot);
}

export function useIsModuleAvailable(id: ModuleId): boolean {
  return useSyncExternalStore(moduleRegistry.subscribe, () => moduleRegistry.isAvailable(id));
}

export interface ModuleState {
  manifest: ModuleManifest;
  enabled: boolean;
  available: boolean;
  unavailableReason: ModuleUnavailableReason | null;
}

export function useModuleStates(): ModuleState[] {
  const version = useModuleRegistryVersion();
  return useMemo(
    () =>
      moduleRegistry.list().map((manifest) => ({
        manifest,
        enabled: moduleRegistry.isEnabled(manifest.id),
        available: moduleRegistry.isAvailable(manifest.id),
        unavailableReason: moduleRegistry.getUnavailableReason(manifest.id),
      })),
    // `version` changes whenever registry state does.
    [version],
  );
}

export function useContributions(slot: ContributionSlot): SectionContribution[] {
  const version = useModuleRegistryVersion();
  return useMemo(() => moduleRegistry.getContributions(slot), [slot, version]);
}
