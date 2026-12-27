/**
 * The venues that are shut for now (the owner's decision of 2026-12-27: six venues, each with something to do in it; docs/PLACES.md §1).
 * They are hidden from lists, pickers and the map; nothing of them is deleted, and old posts and invitations still know their names.
 * The server keeps the same list (`venue_doors`) and refuses new rooms in them.
 */
export const SHUT_VENUES: readonly string[] = ['restaurant', 'park', 'hotel-lobby', 'beach', 'stadium', 'concert-arena', 'festival', 'courtroom', 'shopping-mall'];

export const isVenueOpen = (venueId: string): boolean => !SHUT_VENUES.includes(venueId);
