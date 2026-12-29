import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { roomBelow } from '@/features/world/public';

/**
 * The venue a game leads back into: the one whose screen lies under it, else (the app was closed during the match and opened again) the one its table
 * stands in, which is then joined anew.
 */
export const venueOf = (tableIn: string | null = null): string | null => roomBelow() ?? tableIn;

/** Out of a game: back into the venue it was opened from (the same chair, the room has gone on meanwhile), else to the Games page. */
export function leaveGame(tableIn: string | null = null): void {
  const room = venueOf(tableIn);
  router.dismissTo(room ? ROUTES.worldRoom(room) : ROUTES.games);
}
