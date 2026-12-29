import { featureModules } from '@/features';
import { useAppGateStore } from '@/core/appGate';
import { useSettingsStore } from '@/store/settingsStore';

import { applyModuleOverrides, moduleRegistry } from './modules';

let bootstrapped = false;

/**
 * Registers every feature module and applies the user's saved module toggles.
 * Idempotent; call once at app start.
 */
export function bootstrapModules(): void {
  if (bootstrapped) return;
  bootstrapped = true;

  moduleRegistry.registerAll(featureModules);

  if (__DEV__) {
    for (const issue of moduleRegistry.validate()) console.warn(`[modules] ${issue.message}`);
  }

  // The remote kill switch: what the owner switched off for everyone is unavailable everywhere, with all that needs it.
  const switchOff = () => moduleRegistry.setSwitchedOff(useAppGateStore.getState().config?.disabledFeatures ?? []);
  switchOff();
  useAppGateStore.subscribe(switchOff);

  // Persisted settings load asynchronously; apply overrides once they are in.
  const apply = () => applyModuleOverrides(useSettingsStore.getState().moduleOverrides);
  if (useSettingsStore.persist.hasHydrated()) apply();
  useSettingsStore.persist.onFinishHydration(apply);
}
