/**
 * The venues that were shut on 2026-12-27 and whose scenes were taken away on 2026-12-29 (the owner's decisions; docs/PLACES.md §1).
 * No list, picker or map shows them; old posts, events and invitations still know their names and pictures.
 * The server keeps the same list (`venue_doors`) and refuses new rooms in them.
 */
export const SHUT_VENUES: readonly string[] = ['restaurant', 'park', 'hotel-lobby', 'beach', 'stadium', 'concert-arena', 'festival', 'courtroom', 'shopping-mall'];

export const isVenueOpen = (venueId: string): boolean => !SHUT_VENUES.includes(venueId);

/**
 * The ready-made home is no place to choose (the owner's decision of 2026-12-28: "Evim" is the one home everybody has). It stays open on the server,
 * because a visit to somebody's own home is a room of this venue.
 */
const UNLISTED_VENUES: readonly string[] = ['home'];

/** Is this venue shown in lists, pickers and on the map? */
export const isVenueListed = (venueId: string): boolean => isVenueOpen(venueId) && !UNLISTED_VENUES.includes(venueId);
