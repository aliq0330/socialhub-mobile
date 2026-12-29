import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { chatBelow } from '@/features/chat/public';
import { roomBelow } from '@/features/world/public';

/**
 * The venue a game leads back into: the one whose screen lies under it, else (the app was closed during the match and opened again) the one its table
 * stands in, which is then joined anew.
 */
export const venueOf = (tableIn: string | null = null): string | null => roomBelow() ?? tableIn;

/** Out of a game: back into the venue it was opened from (the same chair, the room has gone on meanwhile) or the chat it was begun in, else to the Games page. */
export function leaveGame(tableIn: string | null = null): void {
  const room = venueOf(tableIn);
  const chat = room ? null : chatBelow();
  router.dismissTo(room ? ROUTES.worldRoom(room) : chat ? ROUTES.chat(chat) : ROUTES.games);
}

/** What the way out is called. */
export const leaveLabel = (tableIn: string | null = null) => (venueOf(tableIn) ? 'games.venue.back' as const : chatBelow() ? 'games.inChat.toChat' as const : 'games.results.backToGames' as const);
