import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { useLanguage } from '@/core/i18n';
import { useModuleRegistryVersion } from '@/core/modules';

import { isVenueListed } from '../engine/open';
import { syncVenueExtensions, venueRegistry } from '../services';
import type { VenueTypeInfo } from '../types';

/** Venue types with their current gate. Re-renders when venues or app modules change. */
export function useVenueTypes(): VenueTypeInfo[] {
  const moduleVersion = useModuleRegistryVersion();
  const registryVersion = useSyncExternalStore(venueRegistry.subscribe, venueRegistry.getSnapshot);
  const language = useLanguage();

  useEffect(() => {
    syncVenueExtensions();
  }, [moduleVersion]);

  return useMemo(
    () => venueRegistry.list().map((definition) => ({ definition, gate: venueRegistry.getGate(definition.id) })),
    // Both counters change whenever the inputs of `getGate` / `list` change.
    [moduleVersion, registryVersion, language],
  );
}

/** The venues people can go to now: for lists, pickers and the map. `useVenueTypes` also knows the hidden ones, for names in old posts and invitations. */
export function useOpenVenueTypes(): VenueTypeInfo[] {
  const types = useVenueTypes();
  return useMemo(() => types.filter((x) => isVenueListed(x.definition.id)), [types]);
}
