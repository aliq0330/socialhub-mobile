import { useMemo } from 'react';

import { useTDynamic } from '@/core/i18n';
import { useVenueTypes } from '@/features/venues';
import { useLiveVenues } from '@/features/world/public';

export interface FriendPlace {
  venueId: string;
  venueName: string;
  /** "at the beach": the venue's own wording, else its name. */
  here: string;
  roomId: string;
}

/** Which of my friends are inside a venue right now, and where (only those who let me see that they are online). */
export function useFriendPlaces(): Record<string, FriendPlace> {
  const live = useLiveVenues();
  const venues = useVenueTypes();
  const td = useTDynamic();
  return useMemo(() => {
    const places: Record<string, FriendPlace> = {};
    for (const [venueId, venue] of Object.entries(live)) {
      const venueName = venues.find((v) => v.definition.id === venueId)?.definition.name ?? venueId;
      for (const f of venue.friends) places[f.userId] = { venueId, venueName, here: td(`venues.types.${venueId}.here`, venueName), roomId: f.roomId };
    }
    return places;
  }, [live, venues, td]);
}
