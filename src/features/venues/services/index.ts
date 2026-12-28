import { moduleRegistry } from '@/core/modules';

import { VenueRegistry, registerBuiltInVenues, type VenueDefinition } from '../engine';
import { VENUE_DEFINITIONS_EXTENSION } from '../types';


/**
 * Registry of venue TYPES for this app. Wired to the app's module registry so a
 * venue that `requires` a module becomes unavailable when that module is off.
 */
export const venueRegistry = new VenueRegistry({
  isModuleAvailable: (moduleId) => moduleRegistry.isAvailable(moduleId),
});
registerBuiltInVenues(venueRegistry);

/**
 * Venue types contributed by OTHER modules through the `venues.definitions`
 * extension point. Call when the module registry changes; it is idempotent.
 */
export function syncVenueExtensions(): void {
  const problems = venueRegistry.syncExtensions(moduleRegistry.getExtensions<VenueDefinition>(VENUE_DEFINITIONS_EXTENSION));
  if (__DEV__) for (const problem of problems) console.warn(`[venues] ${problem.venueId}: ${problem.message}`);
}
