import { useSettingsStore } from '@/store/settingsStore';

import { moduleRegistry } from './instance';
import type { ModuleActionResult, ModuleId } from './types';

/**
 * Enables/disables a module and remembers the user's choice.
 * Persisted overrides are re-applied on the next launch by `bootstrap.ts`.
 */
export function setModuleEnabled(
  id: ModuleId,
  enabled: boolean,
  options: { cascade?: boolean } = {},
): ModuleActionResult {
  const result = enabled ? moduleRegistry.enable(id, options) : moduleRegistry.disable(id, options);
  if (result.ok) {
    const { setModuleOverride } = useSettingsStore.getState();
    for (const changed of result.changed) setModuleOverride(changed, enabled);
  }
  return result;
}

/** Applies persisted overrides on top of manifest defaults. Unknown ids are ignored. */
export function applyModuleOverrides(overrides: Record<string, boolean>): void {
  const order = moduleRegistry.getLoadOrder();
  const ids = Object.keys(overrides)
    .filter((id) => moduleRegistry.has(id))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
  // Enable first (dependencies before dependents), then disable.
  for (const id of ids) if (overrides[id]) moduleRegistry.enable(id, { cascade: true });
  for (const id of [...ids].reverse()) if (!overrides[id]) moduleRegistry.disable(id, { cascade: true });
}

/** Restores every module to its manifest default and forgets saved overrides. */
export function resetModulesToDefaults(): void {
  const manifests = moduleRegistry.getLoadOrder().map((id) => moduleRegistry.getManifest(id));
  for (const manifest of manifests) if (manifest?.defaultEnabled) moduleRegistry.enable(manifest.id, { cascade: true });
  for (const manifest of [...manifests].reverse()) {
    if (manifest && !manifest.defaultEnabled) moduleRegistry.disable(manifest.id, { cascade: true });
  }
  useSettingsStore.getState().clearModuleOverrides();
}
