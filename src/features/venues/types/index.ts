import type { VenueAvailability, VenueDefinition } from '../engine';

/** What UIs need about a venue type: its manifest plus whether it can be used right now. */
export interface VenueTypeInfo {
  definition: VenueDefinition;
  gate: { available: boolean; reason?: string };
}

export interface VenueOverviewItem extends VenueTypeInfo {
  availability: VenueAvailability;
}

/** Extension point other modules contribute custom `VenueDefinition`s to. */
export const VENUE_DEFINITIONS_EXTENSION = 'venues.definitions';
