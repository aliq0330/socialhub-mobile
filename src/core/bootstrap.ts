import { featureModules } from '@/features';
import { useAppGateStore } from '@/core/appGate';

import { moduleRegistry } from './modules';

let bootstrapped = false;

/**
 * Registers every feature module and follows the switches of the staff panel.
 * Idempotent; call once at app start.
 */
export function bootstrapModules(): void {
  if (bootstrapped) return;
  bootstrapped = true;

  moduleRegistry.registerAll(featureModules);

  if (__DEV__) {
    for (const issue of moduleRegistry.validate()) console.warn(`[modules] ${issue.message}`);
  }

  // The remote kill switch: what an admin switched off for everyone is unavailable everywhere, with all that needs it.
  const switchOff = () => moduleRegistry.setSwitchedOff(useAppGateStore.getState().config?.disabledFeatures ?? []);
  switchOff();
  useAppGateStore.subscribe(switchOff);
}
