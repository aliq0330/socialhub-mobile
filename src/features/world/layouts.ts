import { moduleRegistry } from '@/core/modules';

import { createBuiltInLayoutRegistry } from './engine/registry';
import type { WorldLayout } from './engine/types';

/** Extension point other modules use to add the map of a venue type they contribute. */
export const WORLD_LAYOUTS_EXTENSION = 'world.layouts';

/** Shared registry of venue maps for this app (the 15 built-ins plus extension-contributed ones). */
export const worldLayouts = createBuiltInLayoutRegistry();

/** Idempotent: re-reads the layouts contributed through `world.layouts`. */
export function syncWorldLayoutExtensions(): void {
  const problems = worldLayouts.syncExtensions(moduleRegistry.getExtensions<WorldLayout>(WORLD_LAYOUTS_EXTENSION));
  if (__DEV__) for (const p of problems) console.warn(`[world] layout ${p.venueId}: ${p.issues.join(' ')}`);
}
