import { VENUE_TYPE_IDS } from '../../engine/venue-types/index.ts';
import type { SeedRoomSpec } from './inMemoryVenueBackend.ts';

/**
 * Simulated rooms shown in the demo. Participant counts here are FAKE and are
 * labelled as simulated everywhere in the UI.
 */
export const DEMO_ROOMS: readonly SeedRoomSpec[] = [
  { venueTypeId: VENUE_TYPE_IDS.wedding, title: 'Sofia & Mateo', capacity: 30, participants: 14, roles: [['partner', 2], ['witness', 1]], phases: ['ceremony'] },
  { venueTypeId: VENUE_TYPE_IDS.courtroom, title: 'Moot court: Case 12', capacity: 40, participants: 22, roles: [['lawyer', 2], ['participant', 3]], phases: ['in-session'] },
  { venueTypeId: VENUE_TYPE_IDS.concert, title: 'Sunset Sessions Live', capacity: 200, participants: 128, roles: [['dj', 1], ['vip', 6]], phases: ['live'] },
  { venueTypeId: VENUE_TYPE_IDS.concert, title: 'Open Decks Night', capacity: 120, participants: 41, roles: [['dj', 1]] },
  { venueTypeId: VENUE_TYPE_IDS.cinema, title: 'Classic Cinema Club', capacity: 60, participants: 47, phases: ['playing'] },
  { venueTypeId: VENUE_TYPE_IDS.nightclub, title: 'Neon Basement', capacity: 80, participants: 64, roles: [['dj', 1], ['bouncer', 2]] },
  { venueTypeId: VENUE_TYPE_IDS.nightclub, title: 'After Hours', capacity: 40, participants: 40 },
  { venueTypeId: VENUE_TYPE_IDS.cafe, title: 'Morning Coffee Club', capacity: 12, participants: 5 },
  { venueTypeId: VENUE_TYPE_IDS.cafe, title: 'Study Cafe', capacity: 12, participants: 12 },
  { venueTypeId: VENUE_TYPE_IDS.cafe, title: 'Late Espresso', capacity: 16, participants: 9 },
  { venueTypeId: VENUE_TYPE_IDS.restaurant, title: 'Trattoria Nova', capacity: 20, participants: 8 },
  { venueTypeId: VENUE_TYPE_IDS.park, title: 'Central Lawn', capacity: 60, participants: 22 },
];
