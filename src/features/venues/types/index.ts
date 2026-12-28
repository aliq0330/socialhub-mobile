import type { VenueDefinition } from '../engine';

/** What UIs need about a venue type: its manifest plus whether it can be used right now. */
export interface VenueTypeInfo {
  definition: VenueDefinition;
  gate: { available: boolean; reason?: string };
}

/** Extension point other modules contribute custom `VenueDefinition`s to. */
export const VENUE_DEFINITIONS_EXTENSION = 'venues.definitions';
